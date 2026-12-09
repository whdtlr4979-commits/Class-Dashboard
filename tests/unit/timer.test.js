import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TimerModel, formatMMSS, TIMER_PRESETS } from '../../js/tv/timer.js';

test('timer runs, pauses, resumes and finishes', () => {
  const t = new TimerModel();
  t.setDuration(300);
  assert.equal(t.state, 'idle');
  assert.equal(t.remaining(0), 300);
  t.start(0);
  assert.equal(t.state, 'running');
  assert.equal(t.remaining(1500), 299);
  t.pause(100_000);
  assert.equal(t.state, 'paused');
  assert.equal(t.remaining(999_999), 200);
  t.start(200_000);
  assert.equal(t.remaining(300_000), 100);
  assert.equal(t.update(400_000), 'done');
  assert.equal(t.remaining(500_000), 0);
  t.reset();
  assert.equal(t.state, 'idle');
  assert.equal(t.remaining(0), 300);
});

test('formatMMSS', () => {
  assert.equal(formatMMSS(300), '05:00');
  assert.equal(formatMMSS(59), '00:59');
  assert.equal(formatMMSS(4500), '75:00');
});

test('start on done or zero duration does nothing', () => {
  const t = new TimerModel();
  t.setDuration(0);
  t.start(0);
  assert.equal(t.state, 'idle');
  t.setDuration(10);
  t.start(0);
  t.update(20_000);
  t.start(30_000);
  assert.equal(t.state, 'done');
});

test('presets', () => {
  assert.deepEqual(TIMER_PRESETS, [60, 180, 300, 600]);
});

test('done timer blinks for 10 seconds, then stays steady', () => {
  const t = new TimerModel();
  t.setDuration(60);
  t.start(0);
  t.update(61_000);
  assert.equal(t.state, 'done');
  assert.equal(t.isBlinking(65_000), true);
  assert.equal(t.isBlinking(70_500), false);
  t.reset();
  assert.equal(t.isBlinking(0), false);
});
