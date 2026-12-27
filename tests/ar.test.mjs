import test from 'node:test';
import assert from 'node:assert/strict';
import { roomLight } from '../src/ar/blend.ts';
import { SeatTrack } from '../src/ar/track.ts';

const grid = f => Array.from({ length: 12 }, (_, i) => f(i % 3, Math.floor(i / 3))).flat();
const luma = c => c[0] * .299 + c[1] * .587 + c[2] * .114;

test('밝은 방은 거의 그대로, 어두운 방은 어둡게', () => {
  const bright = roomLight(grid(() => [.58, .58, .58])), dark = roomLight(grid(() => [.12, .12, .12]));
  assert.ok(Math.abs(luma(bright.left) - 1) < .06);
  assert.ok(luma(dark.left) < .6 && luma(dark.left) > .4);
  assert.ok(dark.grain > bright.grain);
});
test('빛이 오른쪽에서 오면 오른쪽이 더 밝고, 조명 색을 절반만 따라간다', () => {
  const l = roomLight(grid(x => x === 2 ? [.9, .7, .4] : [.4, .3, .2]));
  assert.ok(luma(l.right) > luma(l.left));
  assert.ok(l.right[0] / l.right[2] > 1.2 && l.right[0] / l.right[2] < .9 / .4);
});
test('잘못된 색 자료는 원래 색으로 둔다', () => {
  assert.deepEqual(roomLight([]).left, [1, 1, 1]);
  assert.deepEqual(roomLight(Array(36).fill(NaN)).right, [1, 1, 1]);
});

const seat = x => ({ x, y: 300, perMeter: 700, upPerMeter: 690, roll: 0, edge: [0, 600, 390, 600], angle: 0, dist: 1 });
test('일정하게 움직이면 화면에 그릴 순간의 위치를 앞서 맞춘다', () => {
  const t = new SeatTrack(35);
  for (let ms = 0; ms <= 480; ms += 16) t.push(seat(ms * .3), ms, ms);
  assert.ok(Math.abs(t.sample(480).x - (480 + 35) * .3) < 1);
});
test('가만히 든 손떨림은 키우지 않는다', () => {
  const t = new SeatTrack(35); let worst = 0;
  for (let i = 0; i < 90; i++) { const x = 200 + (i % 2 ? .3 : -.3); t.push(seat(x), i * 16, i * 16); worst = Math.max(worst, Math.abs(t.sample(i * 16).x - 200)); }
  assert.ok(worst < .6, String(worst));
});
test('추적이 끊기면 숨기고, 잘못된 값은 버린다', () => {
  const t = new SeatTrack();
  t.push(seat(100), 0, 0); t.push(seat(NaN), 16, 16);
  assert.equal(t.sample(16).x, 100);
  assert.ok(t.visible(300)); assert.ok(!t.visible(500));
});
