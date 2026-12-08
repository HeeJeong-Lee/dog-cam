import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rmsToDb, sensitivityToThresholdDb, dbToRatio, createBarkState, evaluateLevel,
} from '../js/bark-logic.js';

const OPTS = { thresholdDb: -30, minDurationMs: 100, cooldownMs: 5000 };

function run(levels) {
  // levels: [ [now, db], ... ] → 짖음이 감지된 시각 목록
  let state = createBarkState();
  const barks = [];
  for (const [now, db] of levels) {
    const r = evaluateLevel(state, { ...OPTS, db, now });
    state = r.state;
    if (r.bark) barks.push(now);
  }
  return barks;
}

test('rmsToDb: 무음은 -Infinity, 최대 진폭은 0dB', () => {
  assert.equal(rmsToDb(new Float32Array(10)), -Infinity);
  assert.equal(rmsToDb([1, -1, 1, -1]), 0);
  assert.equal(rmsToDb([]), -Infinity);
});

test('rmsToDb: 진폭 0.1은 약 -20dB', () => {
  assert.ok(Math.abs(rmsToDb([0.1, -0.1]) - -20) < 1e-9);
});

test('sensitivityToThresholdDb: 범위 양 끝과 범위 밖 값 처리', () => {
  assert.equal(sensitivityToThresholdDb(1), -10);
  assert.equal(sensitivityToThresholdDb(100), -60);
  assert.equal(sensitivityToThresholdDb(500), -60);
  assert.equal(sensitivityToThresholdDb('abc'), -10);
});

test('dbToRatio: 미터 범위 안으로 잘림', () => {
  assert.equal(dbToRatio(-100), 0);
  assert.equal(dbToRatio(10), 1);
  assert.equal(dbToRatio(-Infinity), 0);
  assert.equal(dbToRatio(-35), 0.5);
});

test('짧은 소리(최소 지속시간 미만)는 짖음이 아님', () => {
  assert.deepEqual(run([[0, -10], [50, -10], [100, -50]]), []);
});

test('최소 지속시간 이상 큰 소리면 짖음 감지', () => {
  assert.deepEqual(run([[0, -10], [50, -10], [100, -10]]), [100]);
});

test('쿨다운 동안은 다시 감지하지 않고, 지나면 다시 감지', () => {
  const levels = [
    [0, -10], [100, -10], // 감지 @100
    [200, -50], [1000, -10], [1100, -10], // 쿨다운 중
    [1200, -50], [6000, -10], [6100, -10], // 감지 @6100
  ];
  assert.deepEqual(run(levels), [100, 6100]);
});

test('기존 state 객체를 바꾸지 않음', () => {
  const s = createBarkState();
  evaluateLevel(s, { ...OPTS, db: -10, now: 0 });
  assert.equal(s.loudSince, null);
  assert.ok(Object.isFrozen(s));
});
