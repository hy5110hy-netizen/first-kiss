// AR 시제품: 서린이 내 테이블 건너편에 앉아 짧게 이야기하고, 내가 웃으면 같이 웃는다.
import * as PIXI from 'pixi.js';
import { registerPlugin } from '@capacitor/core';
import { loadCharacter, type Character } from '../character';
import { follow, playPose, restPose, target, type Channels, type Expression } from '../performance';
import { voice } from '../voice';
import { arEye, arSupported, photoEye, type Eye, type Frame, type Placed } from './eye';
import { SeatTrack } from './track';
import { easeLight, fragment, neutral, roomLight } from './blend';

const $ = (id: string) => document.getElementById(id)!;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** 눈 간격에서 잰 얼굴 기준 크기 하나가 실제 몇 m인지 */
const FACE = .205;

const app = new PIXI.Application({ resizeTo: window, backgroundAlpha: 0, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true });
$('stage').appendChild(app.view as any);

// ───────── 상태 ─────────
const track = new SeatTrack();
const light = neutral();
let goal = neutral();
let eye: Eye, character: Character | undefined;
let trackState = 'starting', faceSeen = false, smile = 0, smileAt = 0, dist = 1, angle = 0, frames = 0, fps = 0;
let mood: Expression = 'LOOK', side = 1, warmth = .35, shown = 0, wantShown = 0, forceSmile = 0;
const P: Channels = { ...restPose }, T: Channels = { ...restPose }, pose: Channels = {};

function onFrame(f: Frame) {
  const now = performance.now();
  frames++;
  trackState = f.track;
  if (f.seat) track.push(f.seat, f.time, now);
  if (f.face && f.smile !== undefined) { faceSeen = true; smile += (f.smile - smile) * .2; smileAt = now; }
  if (f.grid) goal = roomLight(f.grid);
}

// ───────── 그리기 ─────────
const filter = new PIXI.Filter(undefined, fragment, {
  uLeft: new Float32Array(3), uRight: new Float32Array(3), uBody: new Float32Array(4), uEdge: new Float32Array(4), uMisc: new Float32Array(4), uFree: 0,
});
filter.resolution = app.renderer.resolution;
const shadow = new PIXI.Sprite(shadowTexture()); shadow.anchor.set(.5, 0); shadow.visible = false;
const body = new PIXI.Container(); body.filters = [filter]; body.visible = false;
app.stage.addChild(shadow, body);

function shadowTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d')!;
  x.scale(1, .5);
  const g = x.createRadialGradient(128, 0, 8, 128, 0, 126);
  g.addColorStop(0, 'rgba(12,8,14,.75)'); g.addColorStop(1, 'rgba(12,8,14,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 128);
  return PIXI.Texture.from(c);
}

let time = 0, breath = 0, blink = 0, nextBlink = 2, glance = 0;
app.ticker.add(() => {
  const dt = Math.min(.1, app.ticker.deltaMS / 1000), now = performance.now();
  time += dt;
  easeLight(light, goal, 1 - Math.exp(-dt * 2.2));
  if (!character) return;
  const seat = track.sample(now), seen = !!seat && track.visible(now);
  // 옆으로 많이 돌아가면 평면 그림이 드러나므로 서서히 흐려진다.
  const facing = seat ? clamp((62 - Math.abs(seat.angle)) / 14) : 0;
  shown += ((seen ? wantShown * facing : 0) - shown) * (1 - Math.exp(-dt * (wantShown ? 3 : 2)));
  if (!wantShown && shown < .01) shown = 0;

  // 표정과 고개
  const smiling = now - smileAt < 500 ? clamp((smile - .15) / .45) : 0, joy = Math.max(smiling, forceSmile);
  const near = seat ? clamp((.62 - seat.dist) / .2) : 0;
  if ((glance -= dt) < -3.5) glance = .5;
  target(T, mood, side, time, near, warmth, mood === 'LOOK' && glance > 0, false);
  T.ParamMouthForm = clamp(T.ParamMouthForm + joy * .8, -1, 1);
  T.ParamEyeSmile = clamp(T.ParamEyeSmile + joy * .8);
  T.ParamBrowY = clamp(T.ParamBrowY + joy * .3, -1, 1);
  T.ParamTere = Math.max(near, joy * .5, warmth > .6 ? .4 : 0);
  if (seat) {
    // 폰이 옆으로 가면 몸은 남고 시선만 따라오는 느낌을 준다.
    const turn = clamp(seat.angle / 45, -1, 1);
    T.ParamBodyAngleX -= turn * 9; T.ParamAngleX -= turn * 5;
    dist = seat.dist; angle = seat.angle;
  }
  // 입을 조금 벌려야 웃는 얼굴로 읽힌다. 눈만 가늘게 뜨면 졸려 보인다.
  T.speech = Math.max(voice.mouthOpen(), joy * .5);
  if (forceSmile > .25) forceSmile = Math.max(.25, forceSmile - dt * .16);
  if ((nextBlink -= dt) < 0) { blink = .16; nextBlink = 2 + Math.random() * 3.2; }
  blink = Math.max(0, blink - dt);
  breath += dt * 1.7;
  follow(P, T, dt, mood === 'AWAY', false);
  playPose(P, time, breath, blink, P.speech, pose);
  character.apply(pose, dt);

  body.visible = !!seat && shown > .004;
  shadow.visible = body.visible && !free;
  if (!seat || !body.visible) return;
  const { view, face } = character, s = seat.perMeter * FACE / face.h;
  const squash = clamp(seat.upPerMeter / Math.max(1, seat.perMeter), .86, 1);
  view.pivot.set(face.x, face.y);
  view.scale.set(s, s * squash);
  view.rotation = seat.roll + P.roll * .4;
  view.position.set(seat.x, seat.y - (pose.ParamBreath - .5) * seat.perMeter * .004);
  // 가까이 가면 그림이 화면보다 커진다. 보이는 부분만 필터에 넘긴다.
  body.filterArea = app.screen;
  const u = filter.uniforms, [ax, ay, bx, by] = seat.edge;
  u.uLeft.set(light.left); u.uRight.set(light.right);
  u.uBody.set([seat.x, seat.perMeter * .22, light.black, light.sat]);
  u.uEdge.set([ax, ay, bx, by]);
  u.uFree = free ? 1 : 0;
  u.uMisc.set([shown, light.grain, time % 10, seat.perMeter]);
  shadow.position.set((ax + bx) / 2, (ay + by) / 2);
  shadow.rotation = Math.atan2(by - ay, bx - ax);
  shadow.width = seat.perMeter * .62; shadow.height = seat.perMeter * .07; shadow.alpha = shown * .5;
});

setInterval(() => {
  fps = frames; frames = 0;
  if (!$('info').hidden) $('info').textContent = [
    `방식 ${eye?.kind === 'ar' ? 'AR' : '사진'} · 추적 ${trackState}`, `카메라 ${fps}회/초 · 화면 ${Math.round(app.ticker.FPS)}회/초`,
    `거리 ${dist.toFixed(2)}m · 옆 ${angle.toFixed(0)}도`, `표정 인식 ${eye?.face ? (performance.now() - smileAt < 500 ? '켜짐' : '얼굴 안 보임') : '없음'} · 미소 ${smile.toFixed(2)}`,
    `빛 ${light.left.map(v => v.toFixed(2)).join(' ')} | ${light.right.map(v => v.toFixed(2)).join(' ')}`,
  ].join('\n');
}, 1000);

// ───────── 대화 ─────────
let scene = 0;
class Stopped extends Error {}
const check = (id: number) => { if (id !== scene) throw new Stopped(); };
const wait = async (ms: number, id: number) => { await new Promise(r => setTimeout(r, ms)); check(id); };

async function say(text: string, id: number, note = false) {
  const el = $('line');
  el.textContent = text; el.className = note ? 'note on' : 'on';
  if (!note) voice.speak(text);
  await wait(1100 + text.length * 105, id);
}
const hush = () => { $('line').className = ''; };

function ask<T>(options: [string, T][], id: number, extra?: (done: (v: T) => void) => () => void) {
  return new Promise<T>((resolve, reject) => {
    const box = $('choices'); let over = false, clean = () => {};
    const done = (v: T) => { if (over) return; over = true; clean(); box.replaceChildren(); clearInterval(guard); id === scene ? resolve(v) : reject(new Stopped()); };
    const guard = setInterval(() => { if (id !== scene) done(undefined as T); }, 200);
    box.replaceChildren(...options.map(([label, value]) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = label; b.onclick = () => done(value); return b; }));
    if (extra) clean = extra(done);
  });
}

/** 카메라로 0.5초 동안 웃는 것이 보이면 끝난다. */
const smileWatch = <T,>(value: T) => (done: (v: T) => void) => {
  let held = 0;
  const t = setInterval(() => { held = performance.now() - smileAt < 300 && smile > .4 ? held + 100 : 0; if (held >= 500) done(value); }, 100);
  return () => clearInterval(t);
};

async function talk() {
  const id = ++scene;
  try {
    mood = 'SHY'; side = 1; warmth = .35; forceSmile = 0; wantShown = 1;
    await wait(1800, id);
    mood = 'LOOK';
    await wait(700, id);
    await say('…와. 진짜 앞에 앉아 있네요.', id);
    await say('화면으로만 보다가 이러니까, 좀 이상해요.', id);
    mood = 'SHY'; side = -1;
    await say('저 지금 조금 긴장했어요.', id);
    mood = 'LOOK'; warmth = .5;
    await say('한 번만 웃어 줄래요?', id);
    const canSee = eye.face && faceSeen;
    if (canSee) { hush(); await say('(폰을 보고 웃어 보세요)', id, true); }
    const how = await ask<'smile' | 'tap' | 'no'>([['웃어 주기', 'tap'], ['먼저 웃어 봐요', 'no']], id, canSee ? smileWatch('smile') : undefined);
    if (how === 'no') {
      mood = 'AWAY'; side = 1;
      await say('…그렇게 나온다고요?', id);
      mood = 'LOOK'; warmth = .8; forceSmile = .9;
      await say('자. 됐죠? 이제 그쪽 차례예요.', id);
    } else {
      warmth = .85; forceSmile = 1;
      await say(how === 'smile' ? '아, 웃었다. 지금 그 얼굴이요.' : '고마워요. 조금 풀렸어요.', id);
      mood = 'SHY'; side = 1;
      await say('…따라 웃게 되잖아요.', id);
    }
    mood = 'LOOK'; forceSmile = .3; warmth = .6;
    await say('여기가 매일 앉는 자리예요?', id);
    const seat = await ask<'home' | 'you'>([['네, 늘 혼자 앉던 자리예요', 'home'], ['오늘은 서린 씨 자리예요', 'you']], id);
    if (seat === 'home') {
      await say('그럼 이쪽은 늘 비어 있었겠네요.', id);
      warmth = .8;
      await say('앞으로는 가끔 제가 앉을게요.', id);
    } else {
      mood = 'SHY'; side = -1; warmth = .85;
      await say('…그런 말은 어디서 배워 와요?', id);
      mood = 'LOOK'; forceSmile = .7;
      await say('안 비워 두면 서운할 거예요.', id);
    }
    if (dist > .62) {
      const start = dist;
      mood = 'SHY'; side = 1;
      await say('근데, 조금만 가까이 와 볼래요?', id);
      await say('(폰을 서린 쪽으로 천천히 가져가 보세요)', id, true);
      mood = 'LOOK';
      if (eye.kind === 'ar') {
        const until = performance.now() + 9000;
        while (performance.now() < until && dist > Math.max(.5, start - .2)) await wait(100, id);
        if (dist < start - .12) { mood = 'SHY'; warmth = .95; await say('…잠깐, 너무 가까운데요.', id); }
        else await say('괜찮아요. 오늘은 이 정도 거리도 좋아요.', id);
      } else await say('괜찮아요. 오늘은 이 정도 거리도 좋아요.', id);
    }
    mood = 'LOOK'; warmth = .75; forceSmile = .5;
    await say('이제 방송국 가 봐야 해요. 이 자리, 비워 둬요.', id);
    await say('또 올게요.', id);
    wantShown = 0; hush();
    await wait(1500, id);
    guide('서린이 돌아갔어요. 테이블 건너편이 조금 허전해 보이나요?', '', [['다시 만나기', () => setup()], ['나가기', leave]]);
  } catch (e) { if (!(e instanceof Stopped)) throw e; }
}

// ───────── 자리 잡기 ─────────
function guide(text: string, small = '', buttons: [string, () => void][] = []) {
  const p = $('gtext'); p.textContent = text;
  if (small) { const s = document.createElement('small'); s.textContent = small; p.append(s); }
  $('gbtns').replaceChildren(...buttons.map(([label, run], i) => { const b = document.createElement('button'); b.className = i ? 'btn' : 'btn main'; b.textContent = label; b.onclick = run; return b; }));
  $('gbtns').hidden = !buttons.length;
  $('guide').hidden = false;
}

let placing = false, misses = 0, free = false;
function setup() {
  scene++; voice.stop(); hush(); $('choices').replaceChildren();
  wantShown = 0; misses = 0; placing = true;
  guide('테이블 앞에 앉아서, 건너편 끝을 눌러 주세요', eye.kind === 'ar' ? '폰을 천천히 좌우로 움직이면 테이블을 더 잘 찾아요' : '테이블의 먼 쪽 끝 선이에요');
}

$('stage').addEventListener('pointerup', async e => {
  if (!placing || !character) return;
  placing = false;
  try {
    const got = await eye.place(e.clientX, e.clientY);
    if (got !== 'none') return seated(got);
    placing = true;
    if (++misses < 2) guide('테이블을 못 찾았어요. 끝부분을 다시 눌러 주세요', trackState === 'dark' ? '방이 어두우면 찾기 어려워요. 불을 켜 보세요' : '폰을 조금 움직인 다음 눌러 보세요');
    else guide('테이블이 잘 안 보여요', '무늬 없는 흰 테이블이나 유리는 찾기 어려워요', eye.kind === 'ar' ? [['그냥 앞에 앉히기', async () => { placing = false; const got = await eye.place(0, 0, true); if (got !== 'none') seated(got); else placing = true; }]] : []);
  } catch { fail('ERR'); }
});
function seated(got: Placed) { free = got === 'free'; track.reset(); shown = 0; $('guide').hidden = true; talk(); }

async function leave() {
  scene++; voice.stop();
  await eye?.stop();
  location.href = './index.html';
}
$('exit').onclick = leave;
$('infobtn').onclick = () => { const on = $('info').hidden; $('info').hidden = !on; $('infobtn').setAttribute('aria-pressed', String(on)); };
document.addEventListener('visibilitychange', () => { if (document.hidden) voice.stop(); });

// ───────── 방 고르기 ─────────
const ROOMS: [string, string][] = [['낮', 'day'], ['스탠드', 'lamp'], ['어두운 밤', 'dim']];
function showRoom(el: HTMLImageElement | HTMLVideoElement) {
  for (const old of $('room').querySelectorAll('video')) (old.srcObject as MediaStream | null)?.getTracks().forEach(t => t.stop());
  $('room').replaceChildren(el);
}
const image = (src: string) => { const i = new Image(); i.src = src; i.alt = ''; return i; };

async function photoMode(tools: boolean) {
  document.body.classList.remove('ar');
  eye = photoEye($('room'));
  const asked = new URLSearchParams(location.search).get('room');
  showRoom(image(`./ar/${ROOMS.some(r => r[1] === asked) ? asked : 'lamp'}.jpg`));
  if (tools) {
    const list = ROOMS.map(([label, id]) => chip(label, () => showRoom(image(`./ar/${id}.jpg`))));
    const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    file.onchange = () => { if (file.files?.[0]) { showRoom(image(URL.createObjectURL(file.files[0]))); setup(); } };
    list.push(chip('내 방 사진', () => file.click()));
    $('rooms').replaceChildren(...list, file); $('rooms').hidden = false;
  }
  await eye.start(onFrame, fail);
  setup();
}
function chip(label: string, run: () => void) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = label; b.onclick = run; return b; }

function fail(code: string) {
  scene++; placing = false; wantShown = 0; voice.stop(); hush(); $('choices').replaceChildren();
  const without: [string, () => void] = ['AR 없이 만나기', async () => { await eye?.stop(); shown = 0; free = false; track.reset(); await photoMode(false); }];
  if (code === 'DENIED') guide('카메라 권한이 꺼져 있어요', '설정에서 카메라를 켜면 내 방에서 만날 수 있어요', [['설정 열기', () => { registerPlugin<{ openSettings(): Promise<void> }>('LipTracker').openSettings().catch(() => { /* 무시 */ }); }], without]);
  else guide('카메라를 켤 수 없어요', code, [without, ['나가기', leave]]);
}

async function boot() {
  voice.init();
  const loading = loadCharacter().then(c => { character = c; body.addChild(c.view); });
  if (await arSupported()) {
    document.body.classList.add('ar');
    eye = arEye();
    try { await eye.start(onFrame, fail); } catch (e: any) { return fail(e?.code || 'ERR'); }
  }
  await loading;
  if (eye) setup();
  else await photoMode(true);
}
boot().catch(e => { console.error(e); guide('불러오지 못했어요', String(e?.message ?? e), [['나가기', leave]]); });
if (import.meta.env.DEV) (window as any).__ar = { state: () => ({ shown, light, seat: track.sample(performance.now()), P, character }), set: (o: any) => { if ('smile' in o) { smile = o.smile; smileAt = 1e12; } if ('mood' in o) mood = o.mood; } };
