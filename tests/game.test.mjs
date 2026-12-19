import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null } });
after(() => vite.close());
const { BeatJudge } = await vite.ssrLoadModule('/src/beat.ts');
const { SmileJudge } = await vite.ssrLoadModule('/src/smile.ts');
const { SpeechMotion } = await vite.ssrLoadModule('/src/speechMotion.ts');
const { CHAPTERS, progress, readAlbum } = await vite.ssrLoadModule('/src/story.ts');

test('Seorin atlas parts fit the texture and each has its own padded region', async () => {
  const { default: regions } = await vite.ssrLoadModule('/src/seorin/regions.json');
  const parts = Object.entries(regions);
  for (const [i, [name, [x, y, w, h]]] of parts.entries()) {
    assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x+w <= 2048 && y+h <= 2048, name);
    for (const [other, [a, b, c, d]] of parts.slice(i+1)) {
      assert.ok(x+w < a || a+c < x || y+h < b || b+d < y, name + ' overlaps ' + other);
    }
  }
});

test('The tilted portrait keeps both irises inside the eyelids and the two lip curves aligned', async () => {
  const { default: regions } = await vite.ssrLoadModule('/src/seorin/regions.json');
  const { default: curves } = await vite.ssrLoadModule('/src/seorin/landmarks.json');
  for (const [side, cx, cy] of [['L', 423, 368], ['R', 575, 329]]) {
    const [x, y, w, h] = regions['Iris' + side].slice(4);
    assert.deepEqual([x+w/2, y+h/2], [cx, cy]);
    const points = curves[side];
    assert.ok(points[0][0] < cx && points.at(-1)[0] > cx);
    for (const [i, [px, top, bottom]] of points.entries()) {
      assert.ok(!i || px > points[i-1][0]);
      assert.ok(top <= bottom);
      if (Math.abs(px-cx) < 4) assert.ok(top < cy && cy < bottom);
    }
  }
  assert.deepEqual(regions.UpperLip.slice(4), regions.LowerLip.slice(4));
  const [x, y, w, h] = regions.UpperLip.slice(4);
  for (const [i, [px, py]] of curves.lip.entries()) {
    assert.ok(!i || px > curves.lip[i-1][0]);
    assert.ok(px > x && px < x+w && py > y && py < y+h);
  }
});

test('Legacy albums carry over unlocks without old portraits and tolerate damaged JSON', () => {
  const img = 'data:image/jpeg;base64,YWJj';
  const old = JSON.stringify({ smile: { t: 7, img }, bell: { t: 4, img }, unknown: { t: 5, img } });
  const saved = JSON.stringify({ bell: { t: 4, img }, peek_ok: { t: 6, img: '"bad data' } });
  assert.deepEqual(readAlbum(saved, old), { smile: { t: 7, img: '' }, bell: { t: 4, img }, peek_ok: { t: 6, img: '' } });
  assert.equal(readAlbum('{', old).smile.t, 7);
  assert.deepEqual(readAlbum(null, '{'), {});
});

test('Only one tap can claim a beat, on either side of the audio callback', () => {
  const b = new BeatJudge();
  b.schedule(1);
  b.schedule(1.6);
  assert.equal(b.tap(1.45).grade, 1);
  assert.equal(b.tap(1.6), null);
  assert.equal(b.tap(1.75), null);
  b.schedule(2.1);
  assert.equal(b.tap(2.1).grade, 2);
});
test('Missed beats do not block later hits or fabricate streaks when tempo changes', () => {
  const b = new BeatJudge();
  b.schedule(0.5);
  const first = b.tap(0.50);
  b.schedule(1.1);
  b.schedule(1.63);
  assert.equal(b.tap(1.36).grade, 0);
  assert.equal(b.tap(1.54).id, first.id + 2);
});
test('Completing the final chapter never unlocks a nonexistent chapter', () => {
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: k => values.get(k), setItem: (k, v) => values.set(k, v)
  }});
  try {
    values.set('fk_ch', 'invalid');
    assert.equal(progress.unlocked, 1);
    for (let i = 2; i <= CHAPTERS.length; ++i) {
      assert.equal(progress.unlock(i), true);
      assert.equal(progress.unlock(i), false);
    }
    assert.equal(progress.unlock(CHAPTERS.length + 1), false);
    assert.equal(progress.unlocked, CHAPTERS.length);
  } finally { delete globalThis.localStorage; }
});
test('Stale camera data cannot supply a smile, fresh consecutive samples can', () => {
  const judge = new SmileJudge(500);
  for (let i = 0; i < 15; ++i) assert.equal(judge.sample(510, 0.9), false);
  assert.equal(judge.sample(940, 0.9), false);
  for (let t = 1040; t <= 1340; t += 100) assert.equal(judge.sample(t, 0.8), false);
  assert.equal(judge.sample(1440, 0.8), true);
});
test('Mouth follows playback boundaries, ignores stale utterances, closes at cancellation', () => {
  const m = new SpeechMotion();
  const a = m.prepare('아 이', false);
  assert.equal(m.sample(100), 0);
  m.mark(a, 0, 100);
  assert.ok(m.sample(160) > 0.6);
  m.mark(a, 1, 170);
  assert.equal(m.sample(200), 0);
  const b = m.prepare('바', true);
  m.mark(b, 0, 500);
  m.finish(a);
  assert.equal(m.sample(515), 0);
  assert.ok(m.sample(600) > 0.5);
  m.finish();
  m.mark(b, 0, 600);
  assert.equal(m.sample(660), 0);
});

const { BLINK_TIME, CUE_ANGLE, blinkOpen, oppositeRoll, pairedTilt, Motion, poseRate } =
  await vite.ssrLoadModule('/src/motion.ts');
const { toRest, portraitFace, lip, neck, bindAngle } = await vite.ssrLoadModule('/src/seorin/geometry.ts');
const { default: parts } = await vite.ssrLoadModule('/src/seorin/regions.json');

test('Leveling the portrait preserves the eye spacing, mouth anchor and neck pivot', () => {
  const points = [parts.IrisL, parts.IrisR].map(([, , , , x, y, w, h]) => toRest(x+w/2, y+h/2));
  const [a, b] = points;
  assert.ok(Math.abs(a.y-b.y) < .001);
  assert.ok(Math.abs((b.x-a.x) - Math.hypot(152,39)) < .001);
  assert.ok(Math.abs(portraitFace.x - (a.x+b.x)/2) < 1e-6);
  assert.ok(Math.abs(portraitFace.y - a.y) < 1e-6);
  const mouth = toRest(lip.x, lip.y);
  assert.ok(Math.abs(mouth.x-portraitFace.x) < 15 && mouth.y > portraitFace.y);
  assert.deepEqual(toRest(neck.x, neck.y), neck);
});

test('Right and left leans move the noses apart around the same contact point', () => {
  // The painted nose and the player outline are measured relative to the lips.
  for (const player of [-28, -17, -10, 10, 17, 28]) {
    const roll = oppositeRoll(player);
    assert.ok(pairedTilt(player, roll));
    assert.ok(!pairedTilt(player, -roll));
    const angle = bindAngle + roll*Math.PI/180;
    const nose = (526-lip.x)*Math.cos(angle) - (421-lip.y)*Math.sin(angle);
    const playerNose = 69*Math.sin(player*Math.PI/180);
    assert.ok(nose*playerNose < 0);
    assert.ok(Math.abs(roll) <= CUE_ANGLE);
    assert.equal(oppositeRoll(-player), -roll);
  }
  for (const angle of [-3, 0, 3]) assert.equal(oppositeRoll(angle), 0);
  assert.ok(!pairedTilt(0, 0));
});

test('Blink closes quickly, holds briefly, and both eyes ease open', () => {
  for (const side of ['L','R']) {
    const at = t => blinkOpen(BLINK_TIME-t, side);
    assert.equal(at(0), 1);
    assert.equal(at(.085), 0);
    assert.equal(at(BLINK_TIME), 1);
    assert.ok(at(.06) < at(BLINK_TIME-.06));
    for (let i=1; i<=228; i++) {
      const delta = at(i/1000)-at((i-1)/1000);
      assert.ok(i < 86 ? delta <= 0 : delta >= 0);
    }
  }
});

test('Gaze leads the head and shoulders at 30, 60 and 120 Hz without overshoot', () => {
  const keys = ['ParamEyeBallX','ParamAngleX','ParamBodyAngleX'];
  const atRate = hz => {
    const m = new Motion(Object.fromEntries(keys.map(k => [k,0])));
    for (let i=0; i<hz/10; i++) {
      for (const k of keys) m.move(k, 1, 1/hz, poseRate(k, false, false));
    }
    const [eye, head, shoulders] = keys.map(k => m.value[k]);
    assert.ok(1 > eye && eye > head && head > shoulders && shoulders > 0);
    for (let i=0; i<hz; i++) {
      const roll = m.move('ParamAngleX', -1, 1/hz, poseRate('ParamAngleZ', false, true));
      assert.ok(roll >= -1 && roll < 1);
    }
    assert.ok(m.value.ParamAngleX < -.999);
    return [eye, head, shoulders];
  };
  const reference = atRate(30);
  for (const hz of [60,120]) atRate(hz).forEach((v,i) => assert.ok(Math.abs(v-reference[i]) < 1e-6));
});
