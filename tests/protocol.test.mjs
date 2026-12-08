import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBarkEvent, makeHello, parseMessage, isValidCamId, mergeHistory } from '../js/protocol.js';

test('isValidCamId: 올바른 형식만 통과', () => {
  assert.equal(isValidCamId('dogcam-abcdefghjkmn'), true);
  assert.equal(isValidCamId('dogcam-abc'), false);
  assert.equal(isValidCamId('dogcam-abcdefghjkm!'), false);
  assert.equal(isValidCamId('other-abcdefghjkmn'), false);
  assert.equal(isValidCamId(null), false);
});

test('mergeHistory: 중복 제거, 최신순, 개수 제한, 원본 유지', () => {
  const a = [makeBarkEvent({ at: 3, db: -1 }), makeBarkEvent({ at: 1, db: -1 })];
  const b = [makeBarkEvent({ at: 2, db: -1 }), makeBarkEvent({ at: 3, db: -1 })];
  const merged = mergeHistory(a, b, 2);
  assert.deepEqual(merged.map((e) => e.at), [3, 2]);
  assert.equal(a.length, 2);
});

const IMG = 'data:image/jpeg;base64,AAAA';

test('정상 bark 메시지는 통과', () => {
  const msg = parseMessage({ type: 'bark', at: 1000, db: -20.4, image: IMG });
  assert.deepEqual({ ...msg }, { type: 'bark', at: 1000, db: -20, image: IMG });
});

test('이미지 없는 bark 메시지도 통과', () => {
  assert.equal(parseMessage({ type: 'bark', at: 1, db: -5 }).image, null);
});

test('jpeg data URL이 아닌 이미지는 거부', () => {
  assert.equal(parseMessage({ type: 'bark', at: 1, db: -5, image: 'javascript:alert(1)' }), null);
  assert.equal(parseMessage({ type: 'bark', at: 1, db: -5, image: 'https://evil.example/x.jpg' }), null);
});

test('숫자가 아닌 시간/크기는 거부', () => {
  assert.equal(parseMessage({ type: 'bark', at: 'now', db: -5 }), null);
  assert.equal(parseMessage({ type: 'bark', at: 1, db: NaN }), null);
});

test('모르는 타입이나 객체가 아닌 값은 거부', () => {
  assert.equal(parseMessage({ type: 'hack' }), null);
  assert.equal(parseMessage('bark'), null);
  assert.equal(parseMessage(null), null);
});

test('hello 메시지는 올바른 기록만 남김', () => {
  const hello = parseMessage({
    type: 'hello',
    history: [{ type: 'bark', at: 1, db: -10 }, { type: 'bark', at: 'x', db: 1 }, 42],
  });
  assert.equal(hello.type, 'hello');
  assert.equal(hello.history.length, 1);
});

test('makeHello는 원본 배열을 복사', () => {
  const history = [makeBarkEvent({ at: 1, db: -1 })];
  const hello = makeHello(history);
  assert.notEqual(hello.history, history);
  assert.deepEqual(hello.history, history);
});
