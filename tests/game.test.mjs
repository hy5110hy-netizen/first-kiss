import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null } });
after(() => vite.close());
const { BeatJudge } = await vite.ssrLoadModule('/src/beat.ts');
const { SmileJudge } = await vite.ssrLoadModule('/src/smile.ts');
const { SpeechMotion } = await vite.ssrLoadModule('/src/speechMotion.ts');
const { CHAPTERS, progress, readAlbum } = await vite.ssrLoadModule('/src/story.ts');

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
